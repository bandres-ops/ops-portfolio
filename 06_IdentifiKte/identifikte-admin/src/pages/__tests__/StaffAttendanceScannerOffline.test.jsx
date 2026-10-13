import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import StaffAttendanceScannerPage from '../StaffAttendanceScannerPage';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../services/api', () => ({ default: { post } }));
vi.mock('@zxing/library', () => ({ BrowserQRCodeReader: class { reset() {} decodeFromVideoDevice() { return Promise.resolve(); } } }));
vi.mock('react-router-dom', () => ({ useParams: () => ({ eventId: 'event-a', controlId: 'control-a' }) }));

describe('staff attendance scanner offline behavior', () => {
  const originalOnline = Object.getOwnPropertyDescriptor(navigator, 'onLine');
  afterEach(() => {
    post.mockReset();
    Object.defineProperty(navigator, 'onLine', originalOnline || { configurable: true, value: true });
  });

  it.each([
    'idk:v1:event-a:registration-a:signature',
    'idk:v2:event-a:registration-a:2:signature',
    `idk:p1:${'a'.repeat(64)}`,
  ])('does not authorize or queue %s without a network connection', async (code) => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    render(<StaffAttendanceScannerPage />);
    fireEvent.change(screen.getByPlaceholderText('También puedes pegar el QR'), { target: { value: code } });
    fireEvent.click(screen.getByText('Validar'));
    expect(await screen.findByText(/No se pudo verificar/)).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
  });
});
