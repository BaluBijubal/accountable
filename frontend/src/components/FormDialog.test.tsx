import { useState, type FormEvent } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { FormDialog } from './FormDialog';

/** A form with one field, open to start with, that knows when something was typed. */
function Harness({
  onSubmit,
  submitLabel,
}: {
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
}) {
  const [open, setOpen] = useState(true);
  const [name, setName] = useState('');
  return (
    <>
      <p>{open ? 'Form open' : 'Form closed'}</p>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Add organization"
        dirty={name !== ''}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.(event);
        }}
        submitLabel={submitLabel}
      >
        <label>
          Name <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </FormDialog>
    </>
  );
}

const formClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

describe('FormDialog (FM1, FM9)', () => {
  it('opens as a dialog with the form, Cancel and Save', () => {
    renderWithApp(<Harness />);
    const dialog = screen.getByRole('dialog', { name: 'Add organization' });
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('sends the form with its submit button, named as asked', async () => {
    const user = userEvent.setup({ delay: null });
    const onSubmit = vi.fn();
    renderWithApp(<Harness onSubmit={onSubmit} submitLabel="Log activity" />);
    await user.click(screen.getByRole('button', { name: 'Log activity' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('closes at once on Cancel when nothing was typed', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await formClosed();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Form closed')).toBeInTheDocument();
  });

  it('closes at once on Escape when nothing was typed', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness />);
    await user.keyboard('{Escape}');
    await formClosed();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks "Discard changes?" on Cancel once something was typed, and Keep editing keeps what was typed', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness />);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Northwind');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    const ask = await screen.findByRole('alertdialog', { name: 'Discard changes?' });
    expect(ask).toHaveTextContent("What you typed in this form won't be saved.");
    await user.click(within(ask).getByRole('button', { name: 'Keep editing' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Northwind');
    expect(screen.getByText('Form open')).toBeInTheDocument();
  });

  it('asks "Discard changes?" on Escape once something was typed, and Discard closes the form', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness />);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Northwind');
    await user.keyboard('{Escape}');

    const ask = await screen.findByRole('alertdialog', { name: 'Discard changes?' });
    await user.click(within(ask).getByRole('button', { name: 'Discard' }));

    await formClosed();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('Form closed')).toBeInTheDocument();
  });
});
