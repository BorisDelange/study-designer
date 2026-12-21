from importlib.metadata import PackageNotFoundError, version

try:
    API_VERSION = version("study-designer-api")
except PackageNotFoundError:  # run from a checkout that was not installed
    API_VERSION = "0.0.0"
