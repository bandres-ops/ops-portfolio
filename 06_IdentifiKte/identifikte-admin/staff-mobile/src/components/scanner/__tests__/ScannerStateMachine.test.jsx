import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ScannerStateMachine } from '../ScannerStateMachine';

describe('ScannerStateMachine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { vibrate: vi.fn() });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts in scanning state', () => {
    render(
      <ScannerStateMachine onValidateQR={vi.fn()}>
        {({ state }) => <div data-testid="state">{state}</div>}
      </ScannerStateMachine>
    );
    expect(screen.getByTestId('state').textContent).toBe('scanning');
  });

  it('transitions to processing then success', async () => {
    const onValidateMock = vi.fn().mockResolvedValue({ status: 'valid' });
    
    let triggerScan;
    render(
      <ScannerStateMachine onValidateQR={onValidateMock}>
        {({ state, handleQrDetect }) => {
          triggerScan = handleQrDetect;
          return <div data-testid="state">{state}</div>;
        }}
      </ScannerStateMachine>
    );

    await act(async () => {
      triggerScan('test-qr-123');
    });

    expect(onValidateMock).toHaveBeenCalledWith('test-qr-123');
    expect(screen.getByTestId('state').textContent).toBe('success');
    expect(navigator.vibrate).toHaveBeenCalled();
  });

  it('auto-recovers back to scanning state after success', async () => {
    const onValidateMock = vi.fn().mockResolvedValue({ status: 'valid' });
    
    let triggerScan;
    render(
      <ScannerStateMachine onValidateQR={onValidateMock}>
        {({ state, handleQrDetect }) => {
          triggerScan = handleQrDetect;
          return <div data-testid="state">{state}</div>;
        }}
      </ScannerStateMachine>
    );

    await act(async () => {
      triggerScan('qr-1');
    });
    
    expect(screen.getByTestId('state').textContent).toBe('success');

    // Fast-forward recovery timer (1200ms for success)
    act(() => {
      vi.advanceTimersByTime(1200);
    });

    expect(screen.getByTestId('state').textContent).toBe('scanning');
  });
});
