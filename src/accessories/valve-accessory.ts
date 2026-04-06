import { CharacteristicValue, PlatformAccessory } from 'homebridge';

import { FunctionCharacteristic } from '../models/function-characteristic';

import { HubspacePlatform } from '../platform';

import { isNullOrUndefined } from '../utils';

import { HubspaceAccessory } from './hubspace-accessory';

/**
 * Accessory for Hubspace smart water valve / water timer devices.
 *
 * Maps the Hubspace "toggle" function (on/off) to the HomeKit Valve service.
 * HomeKit requires three characteristics on a Valve service:
 *   - Active      (0 = inactive/closed, 1 = active/open)  — settable
 *   - InUse       (0 = not in use, 1 = in use)            — read-only, mirrors Active
 *   - ValveType   (0 = generic valve)                      — static
 */
export class ValveAccessory extends HubspaceAccessory {

  /**
   * Creates a new instance of the accessory
   * @param platform Hubspace platform
   * @param accessory Platform accessory
   */
  constructor(platform: HubspacePlatform, accessory: PlatformAccessory) {
    super(platform, accessory, platform.Service.Valve);

    // ValveType must be set before the service is used — 0 = generic valve
    this.service.setCharacteristic(
      this.platform.Characteristic.ValveType,
      this.platform.Characteristic.ValveType.GENERIC_VALVE,
    );

    this.configureValve();
  }

  private configureValve(): void {
    if (this.supportsCharacteristic(FunctionCharacteristic.ValveActive)) {
      // Active controls open / close
      this.service.getCharacteristic(this.platform.Characteristic.Active)
        .onGet(this.getActive.bind(this))
        .onSet(this.setActive.bind(this));

      // InUse is read-only and mirrors Active (water flows when valve is open)
      this.service.getCharacteristic(this.platform.Characteristic.InUse)
        .onGet(this.getInUse.bind(this));
    }
  }

  /**
   * Returns the current Active state of the valve.
   * Hubspace "toggle" reports "on" (open) or "off" (closed).
   */
  private async getActive(): Promise<CharacteristicValue> {
    const deviceFc = this.getFunctionForCharacteristics(FunctionCharacteristic.ValveActive);
    const value = await this.deviceService.getValueAsBoolean(this.device.deviceId, deviceFc);

    if (isNullOrUndefined(value)) {
      throw new this.platform.api.hap.HapStatusError(
        this.platform.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE,
      );
    }

    const active = value!
      ? this.platform.Characteristic.Active.ACTIVE
      : this.platform.Characteristic.Active.INACTIVE;

    // Keep InUse in sync whenever Active is polled
    this.service.updateCharacteristic(this.platform.Characteristic.InUse, active);

    return active;
  }

  /**
   * Opens (1) or closes (0) the valve.
   */
  private async setActive(value: CharacteristicValue): Promise<void> {
    const deviceFc = this.getFunctionForCharacteristics(FunctionCharacteristic.ValveActive);
    const open = value === this.platform.Characteristic.Active.ACTIVE;

    await this.deviceService.setValue(this.device.deviceId, deviceFc, open);

    // Update InUse to match the new Active state immediately
    this.service.updateCharacteristic(
      this.platform.Characteristic.InUse,
      open
        ? this.platform.Characteristic.InUse.IN_USE
        : this.platform.Characteristic.InUse.NOT_IN_USE,
    );
  }

  /**
   * InUse mirrors the Active state — if the valve is open, water is flowing.
   */
  private async getInUse(): Promise<CharacteristicValue> {
    const deviceFc = this.getFunctionForCharacteristics(FunctionCharacteristic.ValveActive);
    const value = await this.deviceService.getValueAsBoolean(this.device.deviceId, deviceFc);

    if (isNullOrUndefined(value)) {
      throw new this.platform.api.hap.HapStatusError(
        this.platform.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE,
      );
    }

    return value!
      ? this.platform.Characteristic.InUse.IN_USE
      : this.platform.Characteristic.InUse.NOT_IN_USE;
  }
}
