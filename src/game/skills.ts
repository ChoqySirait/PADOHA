import { Vector3 } from 'three';
import { SKILLS } from '../config/tuning';
import { Flight } from './flight';

/** Logika murni tiga kemampuan: tangkisan tepat, Hembusan (Q/Y), dan Nyala (R/B). */
export class SkillsManager {
  gustUnlocked = false;
  blazeUnlocked = false;
  gustCooldown = 0;
  gustActive = false;
  gustTimer = 0;
  gustRadius = 0;
  readonly gustOrigin = new Vector3();

  blaze = 0;
  blazeLeft = 0;

  get blazeActive(): boolean {
    return this.blazeLeft > 0;
  }

  get blazeReady(): boolean {
    return this.blazeUnlocked && !this.blazeActive && this.blaze >= SKILLS.blazeMax;
  }

  reset(gustUnlocked: boolean, blazeUnlocked: boolean): void {
    this.gustUnlocked = gustUnlocked;
    this.blazeUnlocked = blazeUnlocked;
    this.gustCooldown = 0;
    this.gustActive = false;
    this.gustTimer = 0;
    this.gustRadius = 0;
    this.blaze = 0;
    this.blazeLeft = 0;
  }

  addBlaze(amount: number): void {
    if (!this.blazeUnlocked || this.blazeActive) return;
    this.blaze = Math.max(0, Math.min(SKILLS.blazeMax, this.blaze + amount));
  }

  tryGust(flight: Flight): boolean {
    if (!this.gustUnlocked || this.gustCooldown > 0 || flight.wind < SKILLS.gustWindCost) return false;
    flight.wind -= SKILLS.gustWindCost;
    this.gustCooldown = SKILLS.gustCooldown;
    this.gustActive = true;
    this.gustTimer = 0;
    this.gustRadius = 0;
    this.gustOrigin.copy(flight.position);
    return true;
  }

  tryBlaze(): boolean {
    if (!this.blazeReady) return false;
    this.blaze = 0;
    this.blazeLeft = SKILLS.blazeDuration;
    return true;
  }

  step(dt: number, flight: Flight): void {
    if (this.gustCooldown > 0) this.gustCooldown = Math.max(0, this.gustCooldown - dt);
    if (this.gustActive) {
      this.gustTimer += dt;
      const u = Math.min(1, this.gustTimer / SKILLS.gustDuration);
      this.gustRadius = u * SKILLS.gustRadius;
      if (this.gustTimer >= SKILLS.gustDuration) {
        this.gustActive = false;
        this.gustRadius = 0;
      }
    }
    if (this.blazeLeft > 0) {
      this.blazeLeft = Math.max(0, this.blazeLeft - dt);
    } else if (this.blazeUnlocked && flight.skimming) {
      this.addBlaze(SKILLS.blazeSkimPerSec * dt);
    }
  }
}
