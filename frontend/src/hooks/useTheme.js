import { useState, useEffect } from 'react';

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('fdc-theme');
    return saved === 'day' ? 'day' : 'night';
  });

  useEffect(() => {
    if (theme === 'day') {
      document.body.classList.add('day');
      document.body.classList.remove('night');
    } else {
      document.body.classList.remove('day');
      document.body.classList.remove('night');
    }
    localStorage.setItem('fdc-theme', theme);
  }, [theme]);

  const toggle = () => setTheme(t => (t === 'day' ? 'night' : 'day'));

  return { theme, toggle };
}
