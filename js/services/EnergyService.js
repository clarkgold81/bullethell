import STORAGE_KEYS from '../utils/StorageKeys.js';

export const MAX_ENERGY = 2;
export const ENERGY_RECHARGE_MS = 60 * 60 * 1000;

export class EnergyService {
    constructor({ storage = globalThis.localStorage, now = () => Date.now() } = {}) {
        this.storage = storage;
        this.now = now;
        this.state = this._load();
        this._refresh();
    }

    _load() {
        try {
            const saved = this.storage.getItem(STORAGE_KEYS.ENERGY);
            if (!saved) return { energy: MAX_ENERGY, nextRechargeAt: null };

            const parsed = JSON.parse(saved);
            if (
                !Number.isInteger(parsed.energy) ||
                parsed.energy < 0 ||
                parsed.energy > MAX_ENERGY ||
                (parsed.nextRechargeAt !== null &&
                    (!Number.isFinite(parsed.nextRechargeAt) || parsed.nextRechargeAt <= 0))
            ) {
                throw new Error('Invalid saved energy state');
            }

            return {
                energy: parsed.energy,
                nextRechargeAt: parsed.energy === MAX_ENERGY ? null : parsed.nextRechargeAt
            };
        } catch (error) {
            console.error('[EnergyService] Failed to load energy state:', error);
            return { energy: MAX_ENERGY, nextRechargeAt: null };
        }
    }

    _save() {
        this.storage.setItem(STORAGE_KEYS.ENERGY, JSON.stringify(this.state));
    }

    _refresh() {
        const now = this.now();
        let changed = false;

        if (this.state.energy < MAX_ENERGY && this.state.nextRechargeAt === null) {
            this.state.nextRechargeAt = now + ENERGY_RECHARGE_MS;
            changed = true;
        }

        while (this.state.energy < MAX_ENERGY && this.state.nextRechargeAt <= now) {
            this.state.energy += 1;
            this.state.nextRechargeAt += ENERGY_RECHARGE_MS;
            changed = true;
        }

        if (this.state.energy === MAX_ENERGY && this.state.nextRechargeAt !== null) {
            this.state.nextRechargeAt = null;
            changed = true;
        }

        if (changed) this._save();
    }

    getStatus() {
        this._refresh();
        return {
            energy: this.state.energy,
            maxEnergy: MAX_ENERGY,
            nextRechargeAt: this.state.nextRechargeAt,
            secondsUntilRecharge: this.state.nextRechargeAt
                ? Math.max(0, Math.ceil((this.state.nextRechargeAt - this.now()) / 1000))
                : 0
        };
    }

    consume() {
        this._refresh();
        if (this.state.energy === 0) return false;

        if (this.state.energy === MAX_ENERGY) {
            this.state.nextRechargeAt = this.now() + ENERGY_RECHARGE_MS;
        }

        this.state.energy -= 1;
        this._save();
        return true;
    }

    grantOne() {
        this._refresh();
        if (this.state.energy >= MAX_ENERGY) return false;

        this.state.energy += 1;
        if (this.state.energy === MAX_ENERGY) this.state.nextRechargeAt = null;
        this._save();
        return true;
    }
}

export const energyService = new EnergyService();
