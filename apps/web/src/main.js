import { jsx as _jsx } from "react/jsx-runtime";
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App, ConfigProvider, theme } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppRouter } from './app/router';
const queryClient = new QueryClient();
ReactDOM.createRoot(document.getElementById('root')).render(_jsx(React.StrictMode, { children: _jsx(QueryClientProvider, { client: queryClient, children: _jsx(ConfigProvider, { theme: {
                algorithm: theme.darkAlgorithm,
                token: {
                    colorPrimary: '#7c9cff',
                    borderRadius: 10
                }
            }, children: _jsx(App, { children: _jsx(AppRouter, {}) }) }) }) }));
