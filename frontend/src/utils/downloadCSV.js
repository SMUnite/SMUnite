/**
 * Authenticated CSV download helper.
 * Works on both localhost (VITE_API_URL=http://localhost:5000) and Vercel (relative /api).
 */
const downloadCSV = async (endpoint, filename) => {
  try {
    const stored = localStorage.getItem('smunite_user') || sessionStorage.getItem('smunite_user');
    const token  = JSON.parse(stored || 'null')?.token;
    const base   = import.meta.env.VITE_API_URL || '';
    const res    = await fetch(`${base}/api/${endpoint}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`Export failed: ${res.status}`);
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('downloadCSV error:', err);
    alert('Export failed. Please try again.');
  }
};

export default downloadCSV;
