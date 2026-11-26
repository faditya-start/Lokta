import { render, screen } from '@testing-library/react';
import App from './App';

it('shows the simulator title and login form when signed out', () => {
  render(<App />);
  expect(screen.getByText('LOKTA Locker Simulator')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Masuk' })).toBeInTheDocument();
});
