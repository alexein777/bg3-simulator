import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';

import { NO_BONUSES, type Build } from '../model';
import { AGONISING_WARLOCK } from '../presets';
import { BonusesPanel } from './BonusesPanel';
import { CharacterPanel } from './CharacterPanel';

let current: Build;

/** The panels with a live build, as the simulator holds it. */
function Editor() {
    const [build, setBuild] = useState(AGONISING_WARLOCK.build);
    current = build;
    return (
        <>
            <CharacterPanel build={build} update={setBuild} />
            <BonusesPanel build={build} update={setBuild} />
        </>
    );
}

describe('Other bonuses', () => {
    test('starts with none', () => {
        render(<Editor />);

        expect(current.bonuses).toEqual(NO_BONUSES);
        expect(screen.getByLabelText('Attack roll bonus')).toHaveValue(0);
        expect(screen.getByLabelText('Spell attack roll die')).toHaveValue('none');
        expect(screen.queryByLabelText('Extra weapon damage')).not.toBeInTheDocument();
    });

    test('edits the weapon attacks: the attack roll bonus, its die, and extra damage rows', async () => {
        const user = userEvent.setup();
        render(<Editor />);

        await user.click(screen.getByRole('button', { name: 'Increase Attack roll bonus' }));
        await user.click(screen.getByRole('button', { name: 'Increase Attack roll bonus' }));
        await user.selectOptions(screen.getByLabelText('Attack roll die'), '1d4');
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a weapon hit' }));
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a weapon hit' }));
        await user.selectOptions(screen.getAllByLabelText('Extra weapon damage')[1], '2');
        await user.selectOptions(screen.getAllByLabelText('Type')[1], 'radiant');

        expect(current.bonuses.weapons).toEqual({
            attackRoll: 2,
            attackDie: '1d4',
            extraDamage: [
                { amount: '1d4', damageType: 'fire' },
                { amount: '2', damageType: 'radiant' },
            ],
        });
        expect(current.bonuses.spells).toEqual(NO_BONUSES.spells);

        await user.click(screen.getByRole('button', { name: 'Remove extra weapon damage 1' }));
        expect(current.bonuses.weapons.extraDamage).toEqual([{ amount: '2', damageType: 'radiant' }]);
    });

    test("edits the spells, and the Character panel's spell line counts them", async () => {
        const user = userEvent.setup();
        render(<Editor />);
        // The Warlock: Charisma +4, proficiency +3.
        expect(screen.getByText(/Spell attacks: \+7 to hit \(Charisma \+4, proficiency \+3\)\. Spell save DC 15\./)).toBeInTheDocument();

        await user.clear(screen.getByLabelText('Spell attack roll bonus'));
        await user.type(screen.getByLabelText('Spell attack roll bonus'), '3');
        await user.click(screen.getByRole('button', { name: 'Increase Spell save DC bonus' }));
        await user.selectOptions(screen.getByLabelText('Spell attack roll die'), '1d6');
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a spell hit' }));

        expect(current.bonuses.spells).toEqual({
            attackRoll: 3,
            attackDie: '1d6',
            extraDamage: [{ amount: '1d4', damageType: 'fire' }],
            saveDc: 1,
        });
        expect(current.bonuses.weapons).toEqual(NO_BONUSES.weapons);
        expect(
            screen.getByText(
                /Spell attacks: \+10 to hit \(Charisma \+4, proficiency \+3, other bonuses \+3\)\. Spell save DC 16, with other bonuses \+1\./,
            ),
        ).toBeInTheDocument();
    });

    test('a bonus goes no higher than +10', async () => {
        const user = userEvent.setup();
        render(<Editor />);

        await user.clear(screen.getByLabelText('Spell save DC bonus'));
        await user.type(screen.getByLabelText('Spell save DC bonus'), '10');

        expect(current.bonuses.spells.saveDc).toBe(10);
        expect(screen.getByRole('button', { name: 'Increase Spell save DC bonus' })).toBeDisabled();
    });
});
