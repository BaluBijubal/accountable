import type { FormEvent } from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { Button, ButtonLink, IconButton } from './Button';

describe('Button', () => {
  it("doesn't send the form it sits in unless it's the submit button", async () => {
    const user = userEvent.setup({ delay: null });
    const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
    const onCancel = vi.fn();
    renderWithApp(
      <form onSubmit={onSubmit} aria-label="Deal">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" size="sm" className="wide">
          Save
        </Button>
      </form>,
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('shows its icon beside its name', () => {
    renderWithApp(<Button icon={<span aria-hidden="true">+</span>}>Add deal</Button>);
    expect(screen.getByRole('button', { name: 'Add deal' })).toHaveTextContent('+Add deal');
  });
});

describe('ButtonLink', () => {
  it('looks like a button and goes to its address', async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = renderWithApp(
      <ButtonLink to="/deals" variant="primary" className="back" icon={<span aria-hidden="true">←</span>}>
        Go to Deals
      </ButtonLink>,
    );
    await user.click(screen.getByRole('link', { name: 'Go to Deals' }));
    expect(router.state.location.pathname).toBe('/deals');
  });

  it('is a secondary link when no variant is given', () => {
    renderWithApp(<ButtonLink to="/">Dashboard</ButtonLink>);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
  });
});

describe('IconButton', () => {
  it('is named by its label, which is also its tooltip, and is pressed like any button', async () => {
    const user = userEvent.setup({ delay: null });
    const onClick = vi.fn();
    renderWithApp(
      <>
        <IconButton label="Delete activity" tone="danger" className="row-action" onClick={onClick}>
          <svg aria-hidden="true" />
        </IconButton>
        <IconButton label="Edit activity">
          <svg aria-hidden="true" />
        </IconButton>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Delete activity' });
    expect(button).toHaveAttribute('data-tip', 'Delete activity');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Edit activity' })).toHaveAttribute('type', 'button');
  });
});
