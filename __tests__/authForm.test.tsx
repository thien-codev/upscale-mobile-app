import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {api} from '../src/api/instance';
import AuthForm from '../src/screens/AuthForm';
import {useSession} from '../src/state/session';

const mockPopToTop = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({useNavigation: () => ({popToTop: mockPopToTop, goBack: mockGoBack, getParent: () => undefined})}));
jest.mock('../src/api/instance', () => ({
  api: {register: jest.fn(), login: jest.fn(), me: jest.fn()},
  apiClient: {resetUnauthorized: jest.fn()},
}));

const tokens = {access_token: 'a', expires_in: 900, token_type: 'bearer'};
const user = {id: '1', email: 'a@b.co', username: 'alex', created_at: '2026-01-01T00:00:00Z'};

const field = (tree: ReactTestRenderer.ReactTestRenderer, label: string) =>
  tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];
const text = (tree: ReactTestRenderer.ReactTestRenderer) => JSON.stringify(tree.toJSON());

async function render(mode: 'signin' | 'register') {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<AuthForm mode={mode} />);
  });
  return tree;
}
const press = (tree: ReactTestRenderer.ReactTestRenderer, label: string) =>
  ReactTestRenderer.act(async () => {
    tree.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress();
  });

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({status: 'guest', user: null, sessionExpired: false});
  (api.me as jest.Mock).mockResolvedValue(user);
});

test('username is required when creating an account', async () => {
  const tree = await render('register');
  expect(text(tree)).not.toContain('optional');
  await ReactTestRenderer.act(async () => {
    field(tree, 'Email').props.onChangeText('a@b.co');
    field(tree, 'Password').props.onChangeText('Secret123');
  });
  await press(tree, 'Create account');
  expect(api.register).not.toHaveBeenCalled();
  expect(text(tree)).toContain('Choose a username');
});

test('after a successful sign-up the whole sign-in flow closes (no return to the sign-in form)', async () => {
  (api.register as jest.Mock).mockResolvedValue(tokens);
  const tree = await render('register');
  await ReactTestRenderer.act(async () => {
    field(tree, 'Email').props.onChangeText('a@b.co');
    field(tree, 'Password').props.onChangeText('Secret123');
    field(tree, 'Username').props.onChangeText(' alex ');
  });
  await press(tree, 'Create account');
  expect(api.register).toHaveBeenCalledWith({email: 'a@b.co', password: 'Secret123', username: 'alex'});
  expect(useSession.getState().status).toBe('authed');
  expect(mockPopToTop).toHaveBeenCalledTimes(1); // closes SignIn and Register together
  expect(mockGoBack).not.toHaveBeenCalled();
});

test('sign-in and sign-up both offer Google, and a provider that is not set up explains itself', async () => {
  for (const mode of ['signin', 'register'] as const) {
    const tree = await render(mode);
    expect(text(tree)).toContain('Continue with Google');
  }
  const tree = await render('signin');
  await press(tree, 'Continue with Google');
  expect(text(tree)).toContain('Google sign-in is not available yet');
});

test('sign-in accepts a username as well as an email and sends it as `username`', async () => {
  (api.login as jest.Mock).mockResolvedValue(tokens);
  const tree = await render('signin');
  expect(text(tree)).toContain('Email or username');
  await ReactTestRenderer.act(async () => {
    field(tree, 'Email or username').props.onChangeText(' alex_99 ');
    field(tree, 'Password').props.onChangeText('whatever');
  });
  await press(tree, 'Sign in');
  expect(api.login).toHaveBeenCalledWith({username: 'alex_99', password: 'whatever'});
  expect(useSession.getState().status).toBe('authed');
});

test('sign-in with nothing typed asks for the email or username', async () => {
  const tree = await render('signin');
  await press(tree, 'Sign in');
  expect(api.login).not.toHaveBeenCalled();
  expect(text(tree)).toContain('Enter your email or username');
});

test('sign-up still needs a real email', async () => {
  const tree = await render('register');
  await ReactTestRenderer.act(async () => {
    field(tree, 'Email').props.onChangeText('not-an-email');
    field(tree, 'Password').props.onChangeText('Secret123');
    field(tree, 'Username').props.onChangeText('alex');
  });
  await press(tree, 'Create account');
  expect(api.register).not.toHaveBeenCalled();
  expect(text(tree)).toContain('Enter a valid email address');
});
