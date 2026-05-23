import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider, CssBaseline, createTheme } from '@mui/material'
import { ApolloProvider } from '@apollo/client/react'
import { Provider } from 'react-redux'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './index.css'
import App from "./app/App.jsx";
import { store } from './store'
import { graphqlClient } from './services/api'

const theme = createTheme({
  palette: {
    primary: { main: '#1565c0' },
    secondary: { main: '#6a1b9a' },
    background: { default: '#f5f7fa', paper: '#ffffff' },
  },
  shape: { borderRadius: 10 },
  typography: {
    h4: { fontWeight: 700 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Provider store={store}>
          <ApolloProvider client={graphqlClient}>
            <AuthProvider>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
            </AuthProvider>
          </ApolloProvider>
        </Provider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
)