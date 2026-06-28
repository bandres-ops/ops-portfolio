import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FilterSystem } from '../FilterSystem';

describe('FilterSystem', () => {
  it('renders input and placeholder correctly', () => {
    render(<FilterSystem placeholder="Search test..." />);
    const input = screen.getByPlaceholderText('Search test...');
    expect(input).toBeInTheDocument();
  });

  it('debounces the filter callback', async () => {
    const onFilterMock = vi.fn();
    render(<FilterSystem onFilter={onFilterMock} debounceMs={100} />);
    
    const input = screen.getByPlaceholderText('Buscar...');
    fireEvent.change(input, { target: { value: 'test' } });

    // Should not be called immediately
    expect(onFilterMock).not.toHaveBeenCalled();

    // Should be called after debounce
    await waitFor(() => {
      expect(onFilterMock).toHaveBeenCalledWith('test');
    });
  });

  it('shows clear button only when there is text and clears it on click', async () => {
    const onFilterMock = vi.fn();
    render(<FilterSystem onFilter={onFilterMock} debounceMs={0} />);
    
    const input = screen.getByPlaceholderText('Buscar...');
    expect(screen.queryByLabelText('Limpiar filtro')).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'text' } });
    
    const clearBtn = await screen.findByLabelText('Limpiar filtro');
    expect(clearBtn).toBeInTheDocument();

    fireEvent.click(clearBtn);
    expect(input.value).toBe('');
    
    await waitFor(() => {
      expect(onFilterMock).toHaveBeenLastCalledWith('');
    });
  });
});
