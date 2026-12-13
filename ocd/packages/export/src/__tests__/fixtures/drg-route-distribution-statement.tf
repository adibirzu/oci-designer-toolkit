# ------ Create Drg Route Distribution Statement
resource "oci_core_drg_route_distribution_statement" "accept_attachment" {

    action = "ACCEPT"
    drg_route_distribution_id = var.distribution_id
    priority = 10
    match_criteria {
        drg_attachment_id = "<SYNTHETIC_DRG_ATTACHMENT_ID>"
        match_type = "DRG_ATTACHMENT_ID"
    }

}

locals {
    accept_attachment_id = oci_core_drg_route_distribution_statement.accept_attachment.id

}
