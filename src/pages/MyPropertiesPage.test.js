import React from "react";
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import MyPropertiesPage from "./MyPropertiesPage";

jest.mock("../context/Web3Context", () => ({
  useWeb3: () => ({
    address: null,
    contracts: {},
    config: null,
    connect: jest.fn(),
    isConnected: false,
    loading: false,
  }),
}));

const propertiesPayload = [
  {
    tokenId: 1,
    title: "Sunset Villa",
    propertyType: "House",
    ownerAddress: "0x0000000000000000000000000000000000000001",
    status: "listed",
  },
  {
    tokenId: 2,
    title: "Downtown Loft",
    propertyType: "Apartment",
    ownerAddress: "0x0000000000000000000000000000000000000002",
    status: "draft",
  },
];

describe("MyPropertiesPage", () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  test("fetches properties and renders the response in a semantic table", async () => {
    let resolveFetch;
    global.fetch.mockReturnValueOnce(new Promise((resolve) => {
      resolveFetch = resolve;
    }));

    render(<MyPropertiesPage />);

    expect(screen.getByRole("status")).toHaveTextContent(/loading properties/i);
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/realfraction/properties",
      expect.objectContaining({
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
      })
    );

    resolveFetch({
      ok: true,
      json: async () => ({ success: true, properties: propertiesPayload }),
    });

    const table = await screen.findByRole("table", { name: /my properties inventory/i });
    expect(table).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /token id/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /title/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /property type/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /owner address/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /status/i })).toBeInTheDocument();

    expect(screen.getByText("Sunset Villa")).toBeInTheDocument();
    expect(screen.getByText("House")).toBeInTheDocument();
    expect(screen.getByText("0x0000000000000000000000000000000000000001")).toBeInTheDocument();
    expect(screen.getByText("listed")).toBeInTheDocument();
    expect(screen.getByText("Downtown Loft")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("shows a friendly error when the properties request fails", async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      statusText: "Server Error",
      json: async () => ({ message: "Properties service is unavailable." }),
    });

    render(<MyPropertiesPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Properties service is unavailable.");
    expect(screen.queryByRole("table", { name: /my properties inventory/i })).not.toBeInTheDocument();
  });
});
