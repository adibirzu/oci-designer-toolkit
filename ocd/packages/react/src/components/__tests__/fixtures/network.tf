resource "oci_core_vcn" "test_vcn" {
  compartment_id = "<COMPARTMENT>"
  display_name = "Synthetic VCN"
  cidr_blocks = ["<VCN_CIDR>"]
  is_ipv6enabled = false
}
resource "oci_core_subnet" "test_subnet" {
  compartment_id = "<COMPARTMENT>"
  display_name = "Synthetic Subnet"
  cidr_block = "<SUBNET_CIDR>"
  vcn_id = oci_core_vcn.test_vcn.id
}
