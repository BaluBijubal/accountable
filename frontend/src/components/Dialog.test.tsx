import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { Dialog } from './Dialog';

function Harness({ description }: { description?: string }) {
  const [open, setOpen] = useState(true);
  return (
    <Dialog open={open} onOpenChange={setOpen} title="Edit deal" description={description} width={720}>
      <label>
        Name <input />
      </label>
    </Dialog>
  );
}

describe('Dialog', () => {
  it('is a dialog named by its title, described by its description', () => {
    renderWithApp(<Harness description="Changes show everywhere at once." />);
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' });
    expect(dialog).toHaveAccessibleDescription('Changes show everywhere at once.');
    expect(dialog).toContainElement(screen.getByRole('textbox', { name: 'Name' }));
  });

  it('has no description when none is given', () => {
    renderWithApp(<Harness />);
    expect(screen.getByRole('dialog', { name: 'Edit deal' })).not.toHaveAttribute('aria-describedby');
  });

  it('closes with its Close button', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('closes with Escape', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(<Harness />);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
