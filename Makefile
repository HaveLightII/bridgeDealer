.PHONY: check test package

check: test
	python3 package_site.py --check

test:
	node --test tests/*.test.cjs
	python3 -B -m unittest discover -s tests

package:
	python3 package_site.py
