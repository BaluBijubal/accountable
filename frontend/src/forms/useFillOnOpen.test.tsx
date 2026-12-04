import { useState } from 'react';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Deal } from '../api/types';
import { renderWithApp } from '../test/render';
import { ContactForm } from './ContactForm';
import { DealForm } from './DealForm';

const deal: Deal = {
  id: 3,
  name: 'Brightwater annual subscription',
  organization_id: 1,
  organization: { id: 1, name: 'Brightwater Clinics' },
  contact_id: null,
  contact: null,
  stage: 'proposal',
  value: 18_500,
  probability: 50,
  close_date: null,
  position: 1,
  expected: 9_250,
  is_late: false,
  created_at: '2026-11-01T10:00:00',
  updated_at: '2026-11-01T10:00:00',
};

/** Draws its form again on demand, each time with a new copy of what the form is given. */
function redrawable(draw: (n: number) => React.ReactElement) {
  let redraw = () => {};
  function Harness() {
    const [n, setN] = useState(0);
    redraw = () => setN((x) => x + 1);
    return draw(n);
  }
  renderWithApp(<Harness />);
  return () => act(() => redraw());
}

describe('an open form keeps what was typed', () => {
  it('when the page draws again with a new copy of the organization (Add contact on its page)', async () => {
    const user = userEvent.setup({ delay: null });
    const redraw = redrawable(() => (
      <ContactForm open onOpenChange={vi.fn()} organization={{ id: 1, name: 'Brightwater Clinics' }} />
    ));
    const name = screen.getByLabelText(/^Name/) as HTMLInputElement;
    await user.type(name, 'Maya Chen');
    redraw();
    expect(name.value).toBe('Maya Chen');
    expect(screen.getByLabelText('Organization')).toHaveTextContent('Brightwater Clinics');
  });

  it('when the record is fetched again with new data (Edit deal)', async () => {
    const user = userEvent.setup({ delay: null });
    const redraw = redrawable((n) => <DealForm open onOpenChange={vi.fn()} deal={{ ...deal, value: 18_500 + n }} />);
    const name = screen.getByLabelText(/^Name/) as HTMLInputElement;
    expect(name.value).toBe('Brightwater annual subscription');
    await user.clear(name);
    await user.type(name, 'Brightwater renewal');
    redraw();
    expect(name.value).toBe('Brightwater renewal');
  });

  it('and fills in afresh each time it opens', async () => {
    const user = userEvent.setup({ delay: null });
    let setOpen: (open: boolean) => void = () => {};
    function Harness() {
      const [open, set] = useState(true);
      setOpen = set;
      return <DealForm open={open} onOpenChange={set} deal={deal} />;
    }
    renderWithApp(<Harness />);
    await user.clear(screen.getByLabelText(/^Name/));
    await user.type(screen.getByLabelText(/^Name/), 'Something else');
    act(() => setOpen(false));
    act(() => setOpen(true));
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe('Brightwater annual subscription');
  });
});
