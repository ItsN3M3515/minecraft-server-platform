# Release process

## The website

The pages in `site/` are copied from the original website by a script that removes everything private and adapts them to the other kinds of server. Fixes made there arrive here with the next version. Before a release, all tests run, the files are scanned for keys, and a person approves the content.

## The camera example

A production deployment triggers a check on the publishing machine. Development previews do not trigger releases.

The publisher reads the completed deployment and checks the browser assets selected by the public page. It extracts four bounded numbers for the offline camera example. No source text, player records, private commit messages or deployment identifiers are copied. A release can leave the example unchanged when a deployment affects another part of the platform.

The publisher checks the previous public revision, allowed files, offline tests, secret scans and release archive before publishing an annotated tag and release. It checks the downloaded archive again. A failed check stops publication. New examples and documentation are curated separately.

[Home](Home.md)
