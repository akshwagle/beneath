// character.js — Character archetypes with physics presets
import { Body } from '../physics/body.js';
import { Vector2D } from '../physics/vector2d.js';

export const STYLES = [
    {   // Character 1 — Grey jacket boy
        color: '#607D8B',        // Blue grey
        glowColor: '#90A4AE',
        accentColor: '#455A64',
        icon: '🧥',
        name: 'Jacket',
    },
    {   // Character 2 — Beige shirt boy
        color: '#D4A574',        // Warm tan
        glowColor: '#FFD54F',
        accentColor: '#A1887F',
        icon: '👕',
        name: 'Beach',
    },
    {   // Character 3 — Pink blouse girl
        color: '#CE93D8',        // Pink/mauve
        glowColor: '#F48FB1',
        accentColor: '#AB47BC',
        icon: '👚',
        name: 'Style',
    }
];

export function calculatePhysicsStats(weight) {
    // Interpolate force based on weight (30kg to 80kg)
    // Heavier = MORE move force (can drag others), stronger jump
    // Lighter = less move force (can only move self), lighter jump
    const t = (weight - 30) / 50; // 0 at 30kg, 1 at 80kg

    // Heavy players get way more force so they can pull the group
    // Light players can still move but won't budge the heavy ones
    const moveForce = 15000 + (35000 - 15000) * t;  // 15k at 30kg → 35k at 80kg
    const jumpForce = 12000 + (28000 - 12000) * t;   // 12k at 30kg → 28k at 80kg

    return { moveForce, jumpForce };
}

export function createVariableWeightBody(playerIndex, weight, position) {
    const style = STYLES[playerIndex];
    return new Body({
        position: position.clone(),
        mass: weight,
        width: 30,  // Fixed size regardless of weight!
        height: 40, // Fixed size regardless of weight!
        color: style.color,
        label: `Player ${playerIndex + 1}`,
        archetype: playerIndex, // Use index for styling lookup later
        restitution: 0.05,
        friction: 0.88,
        linearDrag: 1.2  // Reduced from 2.0 for easier movement
    });
}
