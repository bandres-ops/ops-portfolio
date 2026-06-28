import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { VirtualTable } from '../VirtualTable';

describe('VirtualTable', () => {
  const mockData = Array.from({ length: 100 }, (_, i) => ({
    id: i,
    name: `Item ${i}`,
    status: i % 2 === 0 ? 'Active' : 'Inactive',
  }));

  const mockColumns = [
    { key: 'id', header: 'ID', width: '20%' },
    { key: 'name', header: 'Name', width: '50%' },
    { key: 'status', header: 'Status', render: (row) => <span>Status: {row.status}</span>, width: '30%' },
  ];

  it('renders table headers correctly', () => {
    render(<VirtualTable data={mockData} columns={mockColumns} />);
    
    expect(screen.getByText('ID')).toBeInTheDocument();
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Status')).toBeInTheDocument();
  });

  it('renders only visible items initially (virtualization)', () => {
    // 600 height / 48 row height = ~12 items + 4 buffer = 16 items rendered
    render(<VirtualTable data={mockData} columns={mockColumns} containerHeight={600} rowHeight={48} />);
    
    expect(screen.getByText('Item 0')).toBeInTheDocument();
    expect(screen.getByText('Item 15')).toBeInTheDocument();
    // Item 50 should NOT be in the document
    expect(screen.queryByText('Item 50')).not.toBeInTheDocument();
  });

  it('renders custom column templates', () => {
    render(<VirtualTable data={mockData.slice(0, 1)} columns={mockColumns} />);
    expect(screen.getByText('Status: Active')).toBeInTheDocument();
  });
});
