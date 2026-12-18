module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
    // Примітка: babel-preset-expo (Expo SDK 54+) автоматично підключає
    // react-native-worklets/plugin (він же react-native-reanimated/plugin),
    // тому дублювати його тут не потрібно.
    plugins: [],
  };
};
