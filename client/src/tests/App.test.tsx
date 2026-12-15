import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import App from '@/App';

describe('App', () => {
  it('renders the temporary Sweety heading', () => {
    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Sweety' })).toBeInTheDocument();
    expect(screen.getByText('Blood Glucose Tracker')).toBeInTheDocument();
    expect(screen.getByText('Project initialized successfully.')).toBeInTheDocument();
  });
});
