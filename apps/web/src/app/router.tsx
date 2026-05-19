import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { BookshelfPage } from '../pages/bookshelf/BookshelfPage';
import { BookDashboardPage } from '../pages/dashboard/BookDashboardPage';
import { WorkbenchPage } from '../pages/workbench/WorkbenchPage';

const router = createBrowserRouter([
  { path: '/', element: <BookshelfPage /> },
  { path: '/books/:bookId/dashboard', element: <BookDashboardPage /> },
  { path: '/books/:bookId/workbench', element: <WorkbenchPage /> },
  { path: '*', element: <Navigate to='/' replace /> }
]);

export const AppRouter = () => <RouterProvider router={router} />;
