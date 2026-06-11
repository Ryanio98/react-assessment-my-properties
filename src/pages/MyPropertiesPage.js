import React, { useState, useCallback, useEffect } from "react";
import { Card, Row, Col, Button, Form, Modal } from "react-bootstrap";
import { useWeb3 } from "../context/Web3Context";
import { ConnectGate } from "../components/shared/ConnectGate";
import { ContractGuard } from "../components/shared/ContractGuard";
import { PageLayout, LoadingSpinner, EmptyState } from "../components/shared/PageLayout";
import { useOwnedTokenIds } from "../hooks/useOwnedTokenIds";
import { useTransaction } from "../hooks/useTransaction";
import { getProperties } from "../api/realfraction";
import {
  LISTING_TYPES,
  DEFAULT_LIST_FORM,
  CONTRACT_NAMES,
  SECONDS_PER_DAY,
} from "../config/constants";
import { ethers } from "ethers";

const PROPERTY_TABLE_COLUMNS = [
  { key: "tokenId", label: "Token ID" },
  { key: "title", label: "Title" },
  { key: "propertyType", label: "Property Type" },
  { key: "ownerAddress", label: "Owner Address" },
  { key: "status", label: "Status" },
];

const initialListForm = () => ({
  type: String(LISTING_TYPES.SALE),
  price: DEFAULT_LIST_FORM.price,
  rentDays: DEFAULT_LIST_FORM.rentDays,
  auctionEndHours: DEFAULT_LIST_FORM.auctionEndHours,
});

const displayValue = (value) => {
  if (value === null || value === undefined || value === "") return "N/A";
  return String(value);
};

const getPropertyKey = (property, index) =>
  property.tokenId ?? `${property.ownerAddress || "property"}-${property.title || index}`;

const getFriendlyError = (error) => {
  const message = error?.message?.trim();
  if (message && message !== "Failed to fetch") return message;
  return "Unable to load properties. Check the server connection and try again.";
};

function PropertiesLoadingState() {
  return (
    <div className="properties-loading-frame">
      <LoadingSpinner label="Loading properties..." />
      <div className="properties-skeleton-rows" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

function PropertyDataTable({ properties }) {
  return (
    <div className="properties-table-scroll">
      <table className="properties-data-table" aria-label="My Properties inventory">
        <thead>
          <tr>
            {PROPERTY_TABLE_COLUMNS.map((column) => (
              <th key={column.key} scope="col">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {properties.map((property, index) => (
            <tr key={getPropertyKey(property, index)}>
              <th scope="row">{displayValue(property.tokenId)}</th>
              <td>{displayValue(property.title)}</td>
              <td>{displayValue(property.propertyType)}</td>
              <td className="properties-address-cell">{displayValue(property.ownerAddress)}</td>
              <td>
                <span className="properties-status-pill">{displayValue(property.status)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PropertiesTableSection() {
  const [properties, setProperties] = useState([]);
  const [loadingProperties, setLoadingProperties] = useState(true);
  const [propertiesError, setPropertiesError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setLoadingProperties(true);
    setPropertiesError("");

    getProperties()
      .then((data) => {
        if (cancelled) return;
        setProperties(Array.isArray(data?.properties) ? data.properties : []);
      })
      .catch((error) => {
        if (cancelled) return;
        setProperties([]);
        setPropertiesError(getFriendlyError(error));
      })
      .finally(() => {
        if (!cancelled) setLoadingProperties(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const retryLoad = useCallback(() => {
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <section className="properties-table-section" aria-labelledby="properties-table-title">
      <div className="properties-table-heading">
        <div>
          <p className="properties-table-kicker mb-1">Portfolio data</p>
          <h3 id="properties-table-title" className="my-properties-subtitle mb-0">
            Property inventory
          </h3>
        </div>
        {!loadingProperties && propertiesError && (
          <Button variant="outline-light" size="sm" onClick={retryLoad}>
            Retry
          </Button>
        )}
      </div>

      <div className="properties-table-shell">
        {loadingProperties && <PropertiesLoadingState />}
        {!loadingProperties && propertiesError && (
          <div className="properties-feedback" role="alert">
            <strong>Properties could not be loaded.</strong>
            <p className="mb-0">{propertiesError}</p>
          </div>
        )}
        {!loadingProperties && !propertiesError && properties.length === 0 && (
          <EmptyState message="No properties were returned by the API." />
        )}
        {!loadingProperties && !propertiesError && properties.length > 0 && (
          <PropertyDataTable properties={properties} />
        )}
      </div>
    </section>
  );
}

function MyPropertiesContent() {
  const { address, contracts, config } = useWeb3();
  const { tokenIds, loading } = useOwnedTokenIds(contracts, address);
  const { execute, isPending } = useTransaction();
  const [listModal, setListModal] = useState(null);
  const [listForm, setListForm] = useState(initialListForm());

  const resetListModal = useCallback(() => {
    setListModal(null);
    setListForm(initialListForm());
  }, []);

  const handleList = useCallback(
    async () => {
      if (listModal == null || !contracts?.Marketplace || !contracts?.PropertyNft) return;
      const tokenId = listModal;
      const { type, price, rentDays, auctionEndHours } = listForm;
      const priceWei = ethers.parseEther(price?.trim() || "0");
      if (priceWei === 0n) return;
      const rentDurationSeconds = type === String(LISTING_TYPES.RENT) ? Number(rentDays) * SECONDS_PER_DAY : 0;
      const auctionEndTime =
        type === String(LISTING_TYPES.AUCTION)
          ? Math.floor(Date.now() / 1000) + Number(auctionEndHours || 24) * 3600
          : 0;

      try {
        const marketplaceAddress = config?.Marketplace;
        if (marketplaceAddress) {
          const approved = await contracts.PropertyNft.getApproved(tokenId);
          if (approved !== marketplaceAddress) {
            await execute(
              `approve-${tokenId}`,
              () =>
                contracts.PropertyNft.approve(marketplaceAddress, tokenId).then((tx) => tx.wait()),
              { successMessage: "Approval set.", errorMessage: "Approval failed." }
            );
          }
        }
        await execute(
          `list-${tokenId}`,
          () =>
            contracts.Marketplace.list(
              tokenId,
              type,
              priceWei,
              rentDurationSeconds,
              auctionEndTime
            ).then((tx) => tx.wait()),
          { successMessage: "Listed.", errorMessage: "List failed." }
        );
        resetListModal();
      } catch (_) {}
    },
    [listModal, listForm, contracts, config, execute, resetListModal]
  );

  return (
    <>
      {loading && <LoadingSpinner />}
      {!loading && tokenIds.length === 0 && (
        <EmptyState
          message="You don't own any property NFTs yet. Mint one from Admin if you have minter role."
        />
      )}
      {!loading && tokenIds.length > 0 && (
        <Row xs={1} md={2} lg={3} className="g-4">
          {tokenIds.map((id) => (
            <Col key={id}>
              <Card className="h-100 shadow-sm">
                <Card.Body>
                  <Card.Title>Token #{id}</Card.Title>
                  <Button variant="primary" size="sm" onClick={() => setListModal(id)}>
                    List on Marketplace
                  </Button>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Modal show={listModal != null} onHide={resetListModal} centered aria-labelledby="list-modal-title">
        <Modal.Header closeButton>
          <Modal.Title id="list-modal-title">List Token #{listModal}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-2">
            <Form.Label>Type</Form.Label>
            <Form.Select
              value={listForm.type}
              onChange={(e) => setListForm((f) => ({ ...f, type: e.target.value }))}
            >
              <option value={String(LISTING_TYPES.SALE)}>Sale</option>
              <option value={String(LISTING_TYPES.RENT)}>Rent</option>
              <option value={String(LISTING_TYPES.AUCTION)}>Auction</option>
            </Form.Select>
          </Form.Group>
          <Form.Group className="mb-2">
            <Form.Label>Price (ETH)</Form.Label>
            <Form.Control
              type="text"
              placeholder="0.1"
              value={listForm.price}
              onChange={(e) => setListForm((f) => ({ ...f, price: e.target.value }))}
            />
          </Form.Group>
          {listForm.type === String(LISTING_TYPES.RENT) && (
            <Form.Group className="mb-2">
              <Form.Label>Rent duration (days)</Form.Label>
              <Form.Control
                type="number"
                value={listForm.rentDays}
                onChange={(e) => setListForm((f) => ({ ...f, rentDays: e.target.value }))}
              />
            </Form.Group>
          )}
          {listForm.type === String(LISTING_TYPES.AUCTION) && (
            <Form.Group className="mb-2">
              <Form.Label>Auction end (hours from now)</Form.Label>
              <Form.Control
                type="number"
                value={listForm.auctionEndHours}
                onChange={(e) => setListForm((f) => ({ ...f, auctionEndHours: e.target.value }))}
              />
            </Form.Group>
          )}
          <Button
            variant="primary"
            className="w-100"
            disabled={isPending(`list-${listModal}`) || !listForm.price?.trim()}
            onClick={handleList}
          >
            {isPending(`list-${listModal}`) ? "Confirming…" : "List"}
          </Button>
        </Modal.Body>
      </Modal>
    </>
  );
}

export default function MyPropertiesPage() {
  return (
    <PageLayout title="My Properties" className="my-properties-page">
      <PropertiesTableSection />

      <section className="wallet-properties-section mt-5" aria-labelledby="wallet-properties-title">
        <h3 id="wallet-properties-title" className="my-properties-subtitle mb-3">
          Owned token actions
        </h3>
        <ConnectGate message="Connect your wallet to see your owned property NFTs.">
          <ContractGuard contractNames={CONTRACT_NAMES.PROPERTY_NFT}>
            <MyPropertiesContent />
          </ContractGuard>
        </ConnectGate>
      </section>
    </PageLayout>
  );
}
