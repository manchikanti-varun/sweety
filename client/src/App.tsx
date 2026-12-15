import { Route, Routes } from 'react-router';

function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-center">
      <h1 className="text-4xl font-bold text-rose-600">Sweety</h1>
      <h2 className="text-xl font-medium text-slate-700">Blood Glucose Tracker</h2>
      <p className="text-slate-500">Project initialized successfully.</p>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
