import Phaser from 'phaser';

/**
 * Phaser 3.90's GamepadPlugin keeps pads in a sparse array indexed by the
 * browser's pad slot. If the only controller sits in slot 1 or higher (common
 * after a reconnect, or with a second device attached), stopListeners and
 * disconnectAll hit the empty slot 0 and throw, which kills every scene change.
 * These replacements skip the holes.
 */
type PadPlugin = Phaser.Input.Gamepad.GamepadPlugin & {
  target: EventTarget;
  onGamepadHandler: EventListener;
  sceneInputPlugin: Phaser.Input.InputPlugin & { pluginEvents: Phaser.Events.EventEmitter };
  update: () => void;
  stopListeners: () => void;
};

const proto = Phaser.Input.Gamepad.GamepadPlugin.prototype as unknown as PadPlugin;

proto.stopListeners = function stopListeners(this: PadPlugin): void {
  this.target.removeEventListener('gamepadconnected', this.onGamepadHandler);
  this.target.removeEventListener('gamepaddisconnected', this.onGamepadHandler);
  this.sceneInputPlugin.pluginEvents.off(Phaser.Input.Events.UPDATE, this.update);
  for (const pad of this.gamepads) pad?.removeAllListeners();
};

proto.disconnectAll = function disconnectAll(this: PadPlugin): void {
  for (const pad of this.gamepads) if (pad) (pad.pad as { connected: boolean }).connected = false;
};
