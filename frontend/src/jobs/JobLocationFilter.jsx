import FilterDropdown from '../components/common/FilterDropdown';

export default function JobLocationFilter({ locations, value, onChange, fieldClassName, hideLabel = false }) {
  const sortedLocations = [...locations].sort(([, left], [, right]) => left.localeCompare(right));
  const options = [['', 'All locations'], ...sortedLocations];
  return (
    <FilterDropdown label="Location" title="Filter jobs by location" options={options}
      value={value} onChange={onChange} fieldClassName={fieldClassName} hideLabel={hideLabel}
      disabled={locations.size === 0} searchLabel={locations.size > 8 ? 'Search locations' : undefined}
      emptyMessage="No matching locations." />
  );
}
