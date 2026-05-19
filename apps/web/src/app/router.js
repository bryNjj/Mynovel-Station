import { jsx as _jsx } from "react/jsx-runtime";
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { BookshelfPage } from '../pages/bookshelf/BookshelfPage';
import { BookDashboardPage } from '../pages/dashboard/BookDashboardPage';
import { WorkbenchPage } from '../pages/workbench/WorkbenchPage';
const router = createBrowserRouter([
    { path: '/', element: _jsx(BookshelfPage, {}) },
    { path: '/books/:bookId/dashboard', element: _jsx(BookDashboardPage, {}) },
    { path: '/books/:bookId/workbench', element: _jsx(WorkbenchPage, {}) },
    { path: '*', element: _jsx(Navigate, { to: '/', replace: true }) }
]);
export const AppRouter = () => _jsx(RouterProvider, { router: router });
