// The worklets runtime is native; its own mock runs worklets as plain functions under Jest.
module.exports = jest.requireActual("react-native-worklets/src/mock");
