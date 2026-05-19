import React from 'react';
import ReactDOM from 'react-dom/client';
import { App, ConfigProvider, theme } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRouter } from './app/router';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        theme={{
          algorithm: theme.darkAlgorithm,
          token: {
            colorPrimary: '#7c9cff',
            borderRadius: 10
          }
        }}
      >
        <App>
          <AppRouter />
        </App>
      </ConfigProvider>
    </QueryClientProvider>
  </React.StrictMode>
);
