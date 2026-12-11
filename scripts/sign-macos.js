const { sign } = require('app-builder-lib/out/codeSign/macCodeSign');

module.exports = async function signMacApp(options) {
    if (!/^[0-9a-f]{40}$/i.test(options.identity || '')) {
        throw new Error('No valid macOS signing certificate fingerprint was found in the keychain.');
    }

    // The default builder path replaces this fingerprint with the certificate's display name.
    await sign(options);
};
