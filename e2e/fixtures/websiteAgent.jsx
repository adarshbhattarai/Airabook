// Test-only entry point: included in the Vite dev server, never in the production build.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AppQueryProvider from '@/context/AppQueryProvider';
import { ThemeProvider } from '@/context/ThemeContext';
import { WorkspaceProvider } from '@/context/WorkspaceContext';
import Sidebar from '@/layouts/frame/Sidebar';
import WebsiteAgent from '@/pages/WebsiteAgent';
import '@/index.css';

const query = new URLSearchParams(window.location.search);
const accountId = '00000000-0000-0000-0000-000000000010';
const initialPath = query.get('direct') === '1'
  ? `/v2/enterprise-home/our-agent?accountId=${accountId}`
  : `/v2/enterprise-home?accountId=${accountId}`;
window.history.replaceState(null, '', initialPath);

function WorkspaceFixture() {
  return <div className="flex h-screen bg-background text-foreground"><Sidebar mode="enterprise" /><main className="min-w-0 flex-1 overflow-y-auto"><Routes>
    <Route path="/v2/enterprise-home/our-agent" element={<WebsiteAgent />} />
    <Route path="*" element={<p className="p-8">Enterprise workspace home</p>} />
  </Routes></main></div>;
}

createRoot(document.getElementById('root')).render(
  <ThemeProvider><BrowserRouter><AppQueryProvider><WorkspaceProvider><WorkspaceFixture /></WorkspaceProvider></AppQueryProvider></BrowserRouter></ThemeProvider>,
);
