module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    '@babel/plugin-transform-export-namespace-from',
    ['module-resolver', {root: ['.'], alias: {'@': './src'}}],
    'react-native-worklets/plugin', // must be last
  ],
};
