import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { organizationImpact } from '../api/organizations';
import { activityDeleteText, organizationDeleteText } from '../lib/deleteText';
import { reportBackendUp } from '../lib/useBackendStatus';
import { fakeApi, reply } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { useConfirmDelete } from './ConfirmDelete';
import { Messages } from './Messages';

afterEach(() => {
  reportBackendUp();
});

function Harness({ onDelete }: { onDelete: () => void }) {
  const { ask, dialog } = useConfirmDelete();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          ask({
            loadImpact: async () => ({ contacts: 4, deals: 6 }),
            text: (impact) => organizationDeleteText('Brightwater Clinics', impact),
            onDelete,
          })
        }
      >
        Delete Brightwater
      </button>
      {dialog}
    </>
  );
}

/** Asks the backend what deleting organization 12 would do, as the Organizations table does. */
function AskingHarness({ onDelete }: { onDelete: () => void }) {
  const { ask, dialog } = useConfirmDelete();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          ask({
            loadImpact: () => organizationImpact(12),
            text: (impact) => organizationDeleteText('Brightwater Clinics', impact),
            onDelete,
          })
        }
      >
        Delete Brightwater
      </button>
      {dialog}
      <Messages />
    </>
  );
}

/** An activity has no linked records, so there's nothing to count first. */
function ActivityHarness() {
  const { ask, dialog } = useConfirmDelete();
  return (
    <>
      <button type="button" onClick={() => ask({ text: () => activityDeleteText(), onDelete: () => {} })}>
        Delete activity
      </button>
      {dialog}
    </>
  );
}

describe('ConfirmDelete (DE1, DE2)', () => {
  it('opens with Cancel focused and wording from the impact counts', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness onDelete={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Brightwater Clinics?');
    expect(dialog).toHaveTextContent('Its 4 contacts and 6 deals will be kept, with no organization.');
    expect(dialog).toHaveTextContent("This can't be undone.");
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus());
  });

  it('calls the delete when Delete is pressed, and not on Cancel', async () => {
    const user = userEvent.setup({ delay: null });
    const onDelete = vi.fn();
    renderWithApp(<Harness onDelete={onDelete} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(onDelete).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('closes on Escape without deleting', async () => {
    const user = userEvent.setup({ delay: null });
    const onDelete = vi.fn();
    renderWithApp(<Harness onDelete={onDelete} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    await screen.findByRole('alertdialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('asks at once when there are no linked records to count', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<ActivityHarness />);
    await user.click(screen.getByRole('button', { name: 'Delete activity' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete this activity?' });
    expect(dialog).toHaveTextContent("Delete this activity?This can't be undone.");
  });

  it("asks the backend for the counts, and says so if the record's already gone", async () => {
    const user = userEvent.setup({ delay: null });
    const requests = fakeApi({ 'GET /api/organizations/12/delete-impact': reply(404, { detail: 'Not found' }) });
    renderWithApp(<AskingHarness onDelete={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    expect(await screen.findByText("Couldn't delete it. It no longer exists.")).toBeInTheDocument();
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['GET /api/organizations/12/delete-impact']);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it("says when it couldn't count what would be deleted", async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({ 'GET /api/organizations/12/delete-impact': reply(500, { detail: 'Database is locked' }) });
    renderWithApp(<AskingHarness onDelete={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    expect(
      await screen.findByText(
        "Couldn't check what would be deleted. Check that Accountable is still running, then try again.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('says nothing of its own when Accountable has stopped, as the full-page notice says it', async () => {
    const user = userEvent.setup({ delay: null });
    fakeApi({
      'GET /api/organizations/12/delete-impact': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    renderWithApp(<AskingHarness onDelete={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    // Give a message the time it would take to show.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/^Couldn't/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
