import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { organizationDeleteText } from '../lib/deleteText';
import { renderWithApp } from '../test/render';
import { useConfirmDelete } from './ConfirmDelete';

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

describe('ConfirmDelete (DE1, DE2)', () => {
  it('opens with Cancel focused and wording from the impact counts', async () => {
    const user = userEvent.setup();
    renderWithApp(<Harness onDelete={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Delete Brightwater' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete Brightwater Clinics?');
    expect(dialog).toHaveTextContent('Its 4 contacts and 6 deals will be kept, with no organization.');
    expect(dialog).toHaveTextContent("This can't be undone.");
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus());
  });

  it('calls the delete when Delete is pressed, and not on Cancel', async () => {
    const user = userEvent.setup();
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
});
