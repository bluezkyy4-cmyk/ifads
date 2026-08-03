import React from 'react';

export default function OperationLayout({ header, nav, main, queue, statusBar }) {
  return (
    <div className="flex flex-col h-screen bg-fdc-black overflow-hidden">
      {header}
      <div className="flex flex-1 overflow-hidden">
        {nav}
        <main className="flex-1 overflow-hidden flex flex-col min-w-0">
          <div className="flex-1 overflow-hidden min-h-0">
            {main}
          </div>
          {statusBar}
        </main>
        {queue}
      </div>
    </div>
  );
}
