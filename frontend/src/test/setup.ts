import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
    cleanup();
    // The app saves to localStorage; each test starts from an empty one.
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});
