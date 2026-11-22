import React, { useState } from 'react';
import MainPage from './components/MainPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';

export default function App() {
  const [page, setPage] = useState('main');
  return (
    <div className="app">
      <header>
        <h1>Jira Test Plan Generator</h1>
        <nav>
          <button className={page === 'main' ? 'on' : ''} onClick={() => setPage('main')}>Main Page</button>
          <button className={page === 'settings' ? 'on' : ''} onClick={() => setPage('settings')}>Settings</button>
        </nav>
      </header>
      {/* Both stay mounted so the Main page keeps its input/result when visiting Settings */}
      <div hidden={page !== 'main'}><MainPage /></div>
      <div hidden={page !== 'settings'}><SettingsPage /></div>
    </div>
  );
}
