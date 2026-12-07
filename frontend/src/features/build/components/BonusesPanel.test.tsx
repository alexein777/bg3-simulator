import { render, screen, within } from '@testing-library/react';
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

const row = (name: string) => screen.getByRole('group', { name });

/** Replace a field's text, as a player selects it and types. */
async function retype(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) {
    await user.clear(field);
    await user.type(field, text);
}

describe('Other bonuses', () => {
    test('starts with none, and only the add buttons', () => {
        render(<Editor />);

        expect(current.bonuses).toEqual(NO_BONUSES);
        expect(screen.queryAllByRole('group')).toEqual([]);
        expect(screen.getByRole('button', { name: '+ Attack roll bonus' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '+ Spell save DC bonus' })).toBeInTheDocument();
    });

    test('edits the weapon attacks: named attack roll bonuses and extra damage, typed in', async () => {
        const user = userEvent.setup();
        render(<Editor />);

        await user.click(screen.getByRole('button', { name: '+ Attack roll bonus' }));
        expect(current.bonuses.weapons.toHit).toEqual([{ name: '', count: 0, die: 'd4', flat: 1 }]);
        await user.type(within(row('Weapon attack roll bonus 1')).getByLabelText('Name (optional)'), 'Gloves');
        await retype(user, within(row('Weapon attack roll bonus 1')).getByLabelText('Dice'), '1');
        await user.selectOptions(within(row('Weapon attack roll bonus 1')).getByLabelText('Die'), 'd20');

        await user.click(screen.getByRole('button', { name: '+ Extra damage on a weapon hit' }));
        // A new row adds nothing yet: 0 dice and 0 flat.
        expect(within(row('Extra weapon damage 1')).getByLabelText('Dice')).toHaveValue(0);
        expect(within(row('Extra weapon damage 1')).getByLabelText('Flat')).toHaveValue(0);
        await retype(user, within(row('Extra weapon damage 1')).getByLabelText('Dice'), '1');
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a weapon hit' }));
        const second = row('Extra weapon damage 2');
        await retype(user, within(second).getByLabelText('Flat'), '12');
        await user.selectOptions(within(second).getByLabelText('Type'), 'radiant');

        expect(current.bonuses.weapons).toEqual({
            toHit: [{ name: 'Gloves', count: 1, die: 'd20', flat: 1 }],
            extraDamage: [
                { name: '', count: 1, die: 'd4', flat: 0, damageType: 'fire' },
                { name: '', count: 0, die: 'd4', flat: 12, damageType: 'radiant' },
            ],
        });
        expect(current.bonuses.spells).toEqual(NO_BONUSES.spells);

        await user.click(screen.getByRole('button', { name: 'Remove extra weapon damage 1' }));
        expect(current.bonuses.weapons.extraDamage).toEqual([
            { name: '', count: 0, die: 'd4', flat: 12, damageType: 'radiant' },
        ]);
    });

    test('a list holds at most 10 rows', async () => {
        const user = userEvent.setup();
        render(<Editor />);
        const add = screen.getByRole('button', { name: '+ Spell save DC bonus' });

        for (let i = 0; i < 10; i++) {
            await user.click(add);
        }

        expect(current.bonuses.spells.saveDc).toHaveLength(10);
        expect(add).toBeDisabled();
        await user.click(screen.getByRole('button', { name: 'Remove spell save DC bonus 10' }));
        expect(add).toBeEnabled();
    });

    test('a die is one of d4, d6, d8, d10, d12 and d20', async () => {
        const user = userEvent.setup();
        render(<Editor />);
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a spell hit' }));

        const options = within(within(row('Extra spell damage 1')).getByLabelText('Die')).getAllByRole('option');
        expect(options.map((option) => option.textContent)).toEqual(['d4', 'd6', 'd8', 'd10', 'd12', 'd20']);
    });

    test("edits the spells, and the Character panel's spell line counts them", async () => {
        const user = userEvent.setup();
        render(<Editor />);
        // The Warlock: Charisma +4, proficiency +3.
        expect(screen.getByText(/Spell attacks: \+7 to hit \(Charisma \+4, proficiency \+3\)\. Spell save DC 15\./)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: '+ Spell attack roll bonus' }));
        await user.type(within(row('Spell attack roll bonus 1')).getByLabelText('Name (optional)'), 'Arcane Acuity');
        await retype(user, within(row('Spell attack roll bonus 1')).getByLabelText('Flat'), '3');
        await user.click(screen.getByRole('button', { name: '+ Spell save DC bonus' }));
        await user.click(screen.getByRole('button', { name: '+ Spell save DC bonus' }));
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a spell hit' }));

        expect(current.bonuses.spells).toEqual({
            toHit: [{ name: 'Arcane Acuity', count: 0, die: 'd4', flat: 3 }],
            extraDamage: [{ name: '', count: 0, die: 'd4', flat: 0, damageType: 'fire' }],
            saveDc: [
                { name: '', flat: 1 },
                { name: '', flat: 1 },
            ],
        });
        expect(current.bonuses.weapons).toEqual(NO_BONUSES.weapons);
        expect(
            screen.getByText(
                /Spell attacks: \+10 to hit \(Charisma \+4, proficiency \+3, other bonuses \+3\)\. Spell save DC 17, with other bonuses \+2\./,
            ),
        ).toBeInTheDocument();
    });

    test('a typed amount stays in range: at most 20 dice and +20 flat', async () => {
        const user = userEvent.setup();
        render(<Editor />);
        await user.click(screen.getByRole('button', { name: '+ Spell save DC bonus' }));
        await user.click(screen.getByRole('button', { name: '+ Extra damage on a spell hit' }));

        await retype(user, within(row('Spell save DC bonus 1')).getByLabelText('Bonus'), '20');
        await retype(user, within(row('Extra spell damage 1')).getByLabelText('Dice'), '21');

        expect(current.bonuses.spells.saveDc).toEqual([{ name: '', flat: 20 }]);
        // "21" is out of range, so the last good value, 2, stays.
        expect(current.bonuses.spells.extraDamage[0].count).toBe(2);
    });
});
