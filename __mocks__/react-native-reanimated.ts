// Reanimated needs the native UI runtime; its own mock settles animations at once under Jest.
module.exports = jest.requireActual("react-native-reanimated/mock");
