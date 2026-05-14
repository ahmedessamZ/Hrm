// M10 — Local re-exports of Asset response-shape types from @hrm/types.
// Internal convention: services and controllers import from './entities/asset.entity'
// rather than reaching into @hrm/types directly, for consistency with other modules.
export type {
  AssetStatus,
  AssetCondition,
  AssigneeSummary,
  AdminAssetResource,
  EmployeeAssetResource,
} from '@hrm/types';
