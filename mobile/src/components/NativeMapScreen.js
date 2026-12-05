import React from 'react';
import {Text, View} from 'react-native';

export default function NativeMapScreen() {
  return (
    <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24}}>
      <Text>Native MapLibre is available in Android and iOS builds.</Text>
    </View>
  );
}
