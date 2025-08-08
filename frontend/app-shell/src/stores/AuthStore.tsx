import { createStore } from "@xstate/store";

interface User {
  id: string;
  name: string;
  email: string;
  roles: string[];
}

interface AuthContext {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export const authStore = createStore({
  context: {
    user: null,
    isAuthenticated: false,
    isLoading: false,
    error: null,
  } as AuthContext,
  on: {
    login: (context, event: { email: string; password: string }) => {
      return {
        ...context,
        isLoading: true,
        error: null,
      };
    },
    loginSuccess: (context, event: { user: User }) => ({
      ...context,
      user: event.user,
      isAuthenticated: true,
      isLoading: false,
      error: null,
    }),
    loginFailure: (context, event: { error: string }) => ({
      ...context,
      isLoading: false,
      error: event.error,
    }),
    logout: (context) => ({
      ...context,
      isLoading: true,
    }),
    logoutSuccess: () => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    }),
  },
});

authStore.subscribe((snapshot) => {
  console.log("Auth state updated:", snapshot.context);
});

// Example usage:
// Log in a user
authStore.trigger.login({ email: "user@example.com", password: "password123" });
// => { user: null, isAuthenticated: false, isLoading: true, error: null }

// Simulate successful login
authStore.trigger.loginSuccess({
  user: {
    id: "user-123",
    name: "John Doe",
    email: "user@example.com",
    roles: ["user"],
  },
});
// => { user: {...}, isAuthenticated: true, isLoading: false, error: null }

// Log out
authStore.trigger.logout();
// => { user: {...}, isAuthenticated: true, isLoading: true, error: null }

// Logout success
authStore.trigger.logoutSuccess();
// => { user: null, isAuthenticated: false, isLoading: false, error: null }
