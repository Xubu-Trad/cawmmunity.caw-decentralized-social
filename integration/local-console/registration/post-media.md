# Public images on the local Journal

From a fresh funded local app, choose **Add image** in the Journal or in a public reply. Choose one JPG, PNG or WebP up to 10 MiB, check the thumbnail and write a description if you like. **Remove image** clears the draft attachment. Review the image, text, fee and paying name before confirming.

The browser makes a JPEG up to 1,800 pixels on its longest side and 400 KiB, dropping camera metadata. It signs an 80-character suffix containing a newline and `[image:sha256:<64 lowercase hex digits>]`. The 420-character budget leaves 340 characters for a caption or 271 for a reply with the 69-character parent link. This is a client convention. The existing contract fee and text limit stay the same.

The public JPEG lives on the loopback node. Confirming a post saves the JPEG before asking the wallet to sign. Cancelling the wallet may leave that file on the node. An earlier dismissal of the app's review keeps the image in the current tab only. Do not use private images. This is separate from encrypted messages.

The local image archive is `public-post-media/pictures.sqlite` under the portal home, or under `~/.community-caw/local-dm` with default settings. The separately served client uses the original local server for storage. Each deployment can hold up to 512 records or 128 MiB of JPEG data. The genesis hash, registry and ledger together define a deployment. A duplicate already stored for that deployment still works at capacity. Earlier images remain in the file and keep using disk space. The quota does not bound the total size of a database shared by many deployments. Existing public images stay available until the store is lost or removed. Keep this database with the deployment when making a backup after a clean stop. A chain snapshot alone only preserves references. There is no external hosting or replication of the image bytes.

The browser checks the downloaded bytes against the signed digest before displaying them. If the image is missing or differs, the caption and receipt remain readable. See the receipt for the image fingerprint.

Run `python3 test-post-media.py --separate-relay` with the [social app prerequisites](SOCIAL.md). This test launches a fresh local EVM and separate client, signs a post and reply with different disposable names on desktop and touch, and checks reload and rejection of a mismatching image.
