'use strict';

const { withAndroidManifest } = require('@expo/config-plugins');

const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
const TOOLS_NS = 'http://schemas.android.com/tools';
const BLOCKED_PERMISSIONS = [
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.RECORD_AUDIO',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
];
const BLOCKED_SET = new Set(BLOCKED_PERMISSIONS);

module.exports = function withAndroidNetworkPolicy(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application) {
      throw new Error('ANDROID_APPLICATION_MANIFEST_MISSING');
    }
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || TOOLS_NS;
    application.$ = application.$ || {};
    application.$['android:usesCleartextTraffic'] = 'false';

    for (const permissionElement of ['uses-permission', 'uses-permission-sdk-23', 'uses-permission-sdk-m']) {
      const entries = manifest[permissionElement] || [];
      manifest[permissionElement] = entries.filter((entry) =>
        !BLOCKED_SET.has(entry.$?.['android:name']));
    }
    manifest['uses-permission'] = [
      ...(manifest['uses-permission'] || []),
      ...BLOCKED_PERMISSIONS.map((permission) => ({
        $: {
          'android:name': permission,
          'tools:node': 'remove',
        },
      })),
    ];
    return modConfig;
  });
};
