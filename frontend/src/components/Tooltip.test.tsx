import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { Tooltip } from './Tooltip';

describe('Tooltip', () => {
  it('shows its label when its button has focus', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(
      <Tooltip label="Add a deal at this stage" side="bottom">
        <button type="button">+</button>
      </Tooltip>,
    );
    await user.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Add a deal at this stage');
  });

  it('shows nothing when turned off', async () => {
    const user = userEvent.setup({ delay: null });
    renderWithApp(
      <Tooltip label="Deals" enabled={false}>
        <button type="button">Deals</button>
      </Tooltip>,
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'Deals' })).toHaveFocus();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
