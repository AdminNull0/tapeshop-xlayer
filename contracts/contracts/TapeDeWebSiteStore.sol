// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title TapeDeWebSiteStore
 * @notice TapeKit-compatible on-chain DeWEB file store (SPEC Appendix B.5)
 *         enforcing strict on-chain sha256 verification and bounded reads.
 */
contract TapeDeWebSiteStore {
    uint256 public constant MAX_FILE_BYTES = 65_536;
    uint256 public constant MAX_PATHS_PER_CONTAINER = 20;
    uint256 public constant MAX_PAGE = 50;

    struct StoredFile {
        bytes data;
        string contentType;
        bytes32 sha256Hash;
        uint40 updatedAt;
        uint256 chunkCount;
    }

    mapping(address => mapping(string => StoredFile)) private _files;
    mapping(address => string[]) private _containerPaths;
    mapping(address => mapping(string => uint256)) private _pathIndexPlusOne;

    address[] private _containers;
    mapping(address => bool) private _knownContainer;

    event FileSet(
        address indexed container,
        string path,
        uint32 size,
        bytes32 sha256Hash,
        string contentType
    );
    event FileRemoved(address indexed container, string path);

    error EmptyContent();
    error FileTooLarge(uint256 size, uint256 maxBytes);
    error InvalidPath();
    error Sha256Mismatch(bytes32 expected, bytes32 actual);
    error TooManyFiles(uint256 maxFiles);
    error NoSuchFile();
    error LimitExceeded(uint256 maxPage);

    function setFile(
        string calldata path,
        string calldata contentType,
        bytes calldata content,
        bytes32 declaredSha256
    ) external {
        bytes memory pathBytes = bytes(path);
        if (pathBytes.length == 0 || pathBytes.length > 128) revert InvalidPath();
        if (content.length == 0) revert EmptyContent();
        if (content.length > MAX_FILE_BYTES) {
            revert FileTooLarge(content.length, MAX_FILE_BYTES);
        }

        bytes32 actualSha256 = sha256(content);
        if (actualSha256 != declaredSha256) {
            revert Sha256Mismatch(declaredSha256, actualSha256);
        }

        address container = msg.sender;
        if (!_knownContainer[container]) {
            _knownContainer[container] = true;
            _containers.push(container);
        }

        if (_pathIndexPlusOne[container][path] == 0) {
            if (_containerPaths[container].length >= MAX_PATHS_PER_CONTAINER) {
                revert TooManyFiles(MAX_PATHS_PER_CONTAINER);
            }
            _containerPaths[container].push(path);
            _pathIndexPlusOne[container][path] = _containerPaths[container].length;
        }

        uint256 chunks = (content.length + 24_575) / 24_576;
        _files[container][path] = StoredFile({
            data: content,
            contentType: contentType,
            sha256Hash: actualSha256,
            updatedAt: uint40(block.timestamp),
            chunkCount: chunks
        });

        emit FileSet(
            container,
            path,
            uint32(content.length),
            actualSha256,
            contentType
        );
    }

    function removeFile(string calldata path) external {
        address container = msg.sender;
        uint256 idxPlusOne = _pathIndexPlusOne[container][path];
        if (idxPlusOne == 0) revert NoSuchFile();

        delete _files[container][path];
        uint256 idx = idxPlusOne - 1;
        uint256 lastIdx = _containerPaths[container].length - 1;
        if (idx != lastIdx) {
            string memory lastPath = _containerPaths[container][lastIdx];
            _containerPaths[container][idx] = lastPath;
            _pathIndexPlusOne[container][lastPath] = idx + 1;
        }
        _containerPaths[container].pop();
        delete _pathIndexPlusOne[container][path];

        emit FileRemoved(container, path);
    }

    function fileInfo(
        address container,
        string calldata path
    )
        external
        view
        returns (
            uint32 size,
            string memory contentType,
            bytes32 sha256Hash,
            uint40 updatedAt,
            uint256 chunkCount
        )
    {
        StoredFile storage f = _files[container][path];
        return (
            uint32(f.data.length),
            f.contentType,
            f.sha256Hash,
            f.updatedAt,
            f.chunkCount
        );
    }

    function read(
        address container,
        string calldata path
    ) external view returns (bytes memory) {
        StoredFile storage f = _files[container][path];
        if (f.chunkCount == 0) revert NoSuchFile();
        return f.data;
    }

    function readRange(
        address container,
        string calldata path,
        uint256 offset,
        uint256 len
    ) external view returns (bytes memory) {
        StoredFile storage f = _files[container][path];
        if (f.chunkCount == 0) revert NoSuchFile();
        uint256 total = f.data.length;
        if (offset >= total || len == 0) {
            return new bytes(0);
        }
        uint256 end = offset + len;
        if (end > total) end = total;
        uint256 outLen = end - offset;
        bytes memory slice = new bytes(outLen);
        for (uint256 i = 0; i < outLen; i++) {
            slice[i] = f.data[offset + i];
        }
        return slice;
    }

    function pathCount(address container) external view returns (uint256) {
        return _containerPaths[container].length;
    }

    function pathsRange(
        address container,
        uint256 from,
        uint256 n
    ) external view returns (string[] memory) {
        if (n > MAX_PAGE) revert LimitExceeded(MAX_PAGE);
        string[] storage all = _containerPaths[container];
        if (from >= all.length || n == 0) return new string[](0);
        uint256 end = from + n;
        if (end > all.length) end = all.length;
        string[] memory out = new string[](end - from);
        for (uint256 i = from; i < end; i++) {
            out[i - from] = all[i];
        }
        return out;
    }

    function paths(address container) external view returns (string[] memory) {
        return _containerPaths[container];
    }

    function containerCount() external view returns (uint256) {
        return _containers.length;
    }

    function getContainers(
        uint256 offset,
        uint256 limit
    ) external view returns (address[] memory) {
        if (limit > MAX_PAGE) revert LimitExceeded(MAX_PAGE);
        if (offset >= _containers.length || limit == 0) {
            return new address[](0);
        }
        uint256 end = offset + limit;
        if (end > _containers.length) end = _containers.length;
        address[] memory out = new address[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            out[i - offset] = _containers[i];
        }
        return out;
    }
}
