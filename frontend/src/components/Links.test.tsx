import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithApp } from '../test/render';
import { RecordLink, Website } from './Links';

describe('RecordLink (TB5, TB7)', () => {
  it("links a record's name to its page", async () => {
    const user = userEvent.setup({ delay: null });
    const { router } = renderWithApp(
      <RecordLink to="/organizations" record={{ id: 12, name: 'Brightwater Clinics' }} none="No organization" />,
    );
    const link = screen.getByRole('link', { name: 'Brightwater Clinics' });
    expect(link).toHaveAttribute('href', '/organizations/12');
    await user.click(link);
    expect(router.state.location.pathname).toBe('/organizations/12');
  });

  it('says "No organization" when the link was cleared', () => {
    renderWithApp(<RecordLink to="/organizations" record={null} none="No organization" />);
    expect(screen.getByText('No organization')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it("shows a record that isn't saved yet by name, with no link", () => {
    renderWithApp(<RecordLink to="/organizations" record={{ id: -1, name: 'Northwind' }} none="No organization" />);
    expect(screen.getByText('Northwind')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('Website (FM2)', () => {
  it('opens a web address in a new tab, shown without its http and www', () => {
    renderWithApp(<Website url="https://www.brightwater.example/" />);
    const link = screen.getByRole('link', { name: 'brightwater.example' });
    expect(link).toHaveAttribute('href', 'https://www.brightwater.example/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it("shows a website that doesn't start with http:// or https:// as typed, with no link", () => {
    renderWithApp(<Website url="brightwater.example" />);
    expect(screen.getByText('brightwater.example')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says None when there is no website', () => {
    renderWithApp(<Website url={null} />);
    expect(screen.getByText('None')).toBeInTheDocument();
  });
});
