// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AccountForm } from '../../src/pages/auth/AccountForm';

const session = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock('../../src/context/Session', () => ({ useSession: () => session }));

afterEach(() => {
  cleanup();
  session.signIn.mockReset();
});

test('registration blocks missing names and password', async () => {
  render(<MemoryRouter><AccountForm create /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText('Enter your first name')).toBeVisible();
  expect(screen.getByText('Use at least 10 characters')).toBeVisible();
  expect(session.signIn).not.toHaveBeenCalled();
});

test('sign-in displays a usable error when credentials are rejected', async () => {
  session.signIn.mockRejectedValue(new Error('Bad credentials'));
  render(<MemoryRouter><AccountForm /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'learner@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'example-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in failed');
  expect(session.signIn).toHaveBeenCalledWith({ email: 'learner@example.test', password: 'example-password' });
});
