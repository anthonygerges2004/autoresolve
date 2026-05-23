import { ApolloClient, HttpLink, InMemoryCache, from } from '@apollo/client';
import { setContext } from '@apollo/client/link/context';

const authLink = setContext((_, { headers }) => {
  let token = null;
  try {
    const raw = sessionStorage.getItem('auth');
    if (raw) token = JSON.parse(raw)?.token ?? null;
  } catch {
    token = null;
  }
  return {
    headers: {
      ...headers,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  };
});

export const graphqlClient = new ApolloClient({
  link: from([authLink, new HttpLink({ uri: '/graphql' })]),
  cache: new InMemoryCache(),
  // Avoid “Download the Apollo DevTools…” console noise during local dev.
  connectToDevTools: false,
});
