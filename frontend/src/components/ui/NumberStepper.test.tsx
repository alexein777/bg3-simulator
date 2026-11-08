import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { NumberStepper } from './NumberStepper';

function Harness({ onChange }: { onChange: (value: number) => void }) {
    const [value, setValue] = useState(10);
    return (
        <NumberStepper
            id="score"
            label="Score"
            value={value}
            min={8}
            max={12}
            badge="+0"
            onChange={(next) => {
                setValue(next);
                onChange(next);
            }}
        />
    );
}

test('buttons step within the bounds and disable at each end', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);
    const increase = screen.getByRole('button', { name: 'Increase Score' });
    const decrease = screen.getByRole('button', { name: 'Decrease Score' });

    await user.click(increase);
    await user.click(increase);

    expect(screen.getByLabelText('Score')).toHaveValue(12);
    expect(increase).toBeDisabled();
    await user.click(decrease);
    expect(onChange.mock.calls.map(([v]) => v)).toEqual([11, 12, 11]);
    expect(screen.getByText('+0')).toBeInTheDocument();
});

test('typing reports only in-range whole numbers and resets on blur', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByLabelText('Score');

    fireEvent.change(input, { target: { value: '1' } });
    expect(input).toHaveValue(1);
    fireEvent.change(input, { target: { value: '9' } });
    fireEvent.change(input, { target: { value: '' } });

    expect(onChange.mock.calls.map(([v]) => v)).toEqual([9]);
    fireEvent.blur(input);
    expect(input).toHaveValue(9);
});
