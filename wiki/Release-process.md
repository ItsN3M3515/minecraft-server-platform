# Release process

The public history starts with the offline example. Each version covers the example and documentation together. Private deployment versions follow their own schedule.

1. Review the proposed public diff, including authors, filenames and any new links. Export only explicitly selected material.
2. Run `node --test policy.test.mjs` and `node demo.mjs`. Compare expected decisions with the table in the README. Scan the full candidate history for secrets and review the release archive separately.
3. Update the changelog. After review, create an annotated version tag and publish release notes from that tag. Refresh the GitHub Wiki from the tagged wiki directory.
4. Download the release source into an empty directory and repeat the tests. Check the wiki links as a signed-out reader.

Use a patch version for corrections, a minor version for compatible new scenarios and a major version for incompatible CLI changes. To reproduce an earlier release, choose its tag and use the wiki files bundled in that version.

[Home](Home.md)
