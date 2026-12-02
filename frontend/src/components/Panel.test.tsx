import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Panel } from './Panel';

describe('Panel', () => {
  it('is a region named by its title, with the text beside the title', () => {
    render(
      <Panel title="Timeline" aside="Newest first">
        <p>Called Maya</p>
      </Panel>,
    );
    const panel = screen.getByRole('region', { name: 'Timeline' });
    expect(panel).toHaveTextContent('Newest first');
    expect(panel).toHaveTextContent('Called Maya');
    expect(screen.getByRole('heading', { level: 2, name: 'Timeline' })).toBeInTheDocument();
  });

  it('can have the text beside the title with no title', () => {
    render(<Panel aside="Updated just now">Figures</Panel>);
    expect(screen.getByText('Updated just now')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('has no heading and no name when it has no title', () => {
    render(
      <Panel as="div" className="extra">
        Just the content
      </Panel>,
    );
    expect(screen.getByText('Just the content')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('can be a complementary panel', () => {
    render(<Panel as="aside" title="Details" />);
    expect(screen.getByRole('complementary', { name: 'Details' })).toBeInTheDocument();
  });
});
