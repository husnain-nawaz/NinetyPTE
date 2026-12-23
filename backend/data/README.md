# IP country data

`user-country.mmdb.gz` is a gzipped copy of the [ip-location-db user-country dataset](https://github.com/sapics/ip-location-db), published under the [Public Domain Dedication and License 1.0](https://opendatacommons.org/licenses/pddl/1-0/). The snapshot was built on December 23, 2026. The uncompressed SHA-256 is `4a20d3c1aad7104e1c7b554accddddcb3bcb8effa6cea7ba2c0975f9e00f3570`.

To refresh it, download the combined `user-country.mmdb` file from the latest release, verify it against the publisher's checksum, and gzip it. The app reads the bundled file locally and does not download data while serving visitors.
